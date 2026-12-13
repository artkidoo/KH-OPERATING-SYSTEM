import React, { useCallback, useEffect, useState } from "react";
import { api } from "../../services/api";
import type {
  ArtistOpportunityItem,
  ArtistOpportunityType,
  CuratorProfile,
  DiscoveryPlaylist,
  ModerationReportItem,
  SystemAdminRole,
} from "../../types";
import {
  Award,
  CheckCircle2,
  Flag,
  ListMusic,
  Plus,
  RefreshCw,
  Settings2,
  ShieldCheck,
  Trash2,
  UserCheck,
} from "lucide-react";

export const AdminGrowthDiscoveryTab: React.FC<{
  currentUserRole?: SystemAdminRole;
  onRefreshStats?: () => void;
}> = ({ onRefreshStats }) => {
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState<string | null>(null);

  const [opportunities, setOpportunities] = useState<ArtistOpportunityItem[]>([]);
  const [curators, setCurators] = useState<CuratorProfile[]>([]);
  const [playlists, setPlaylists] = useState<DiscoveryPlaylist[]>([]);
  const [reports, setReports] = useState<ModerationReportItem[]>([]);

  // Config
  const [freeMaxFans, setFreeMaxFans] = useState("250");
  const [freeMonthlySubmissions, setFreeMonthlySubmissions] = useState("3");
  const [requireCuratorVerification, setRequireCuratorVerification] = useState(true);
  const [autoPublishVerifiedOpportunities, setAutoPublishVerifiedOpportunities] = useState(true);

  // New opportunity form
  const [oppTitle, setOppTitle] = useState("");
  const [oppOrganizer, setOppOrganizer] = useState("");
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
      const res = await api.adminGrowth.getOverview();
      setOpportunities(res.opportunities || []);
      setCurators(res.curators || []);
      setPlaylists(res.playlists || []);
      setReports(res.reports || []);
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
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const handleCreateOpportunity = async (e: React.FormEvent) => {
    e.preventDefault();
    setNotice(null);
    try {
      await api.adminGrowth.createOpportunity({
        title: oppTitle.trim(),
        organizer: oppOrganizer.trim(),
        opportunityType: oppType,
        summary: oppSummary.trim(),
        genres: oppGenres.split(",").map((s) => s.trim()).filter(Boolean),
        location: oppLocation.trim() || "Global",
        deadline: oppDeadline.trim() || undefined,
        applicationUrl: oppUrl.trim() || undefined,
        verificationStatus: oppVerified ? "verified" : "unverified",
        status: oppVerified ? "published" : "draft",
      });
      setOppTitle("");
      setOppOrganizer("");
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
            Verify artist opportunities, approve playlist curators, disclose sponsored collections, resolve reports, and manage fair Starter limits.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void loadAll()}
          className="inline-flex items-center gap-1.5 rounded-xl border border-theme-main bg-theme-card px-3.5 py-2 text-xs font-bold text-theme-main cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} /> Refresh
        </button>
      </div>

      {notice && (
        <div className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-4 py-2.5 text-xs text-emerald-400 font-medium">
          {notice}
        </div>
      )}

      {/* 1. Opportunities Management */}
      <section className="rounded-2xl border border-theme-main bg-theme-card p-5 space-y-4">
        <div className="flex items-center gap-2 text-sm font-bold text-theme-main">
          <Award className="w-4 h-4 text-red-400" />
          <span>Verified Artist Opportunities ({opportunities.length})</span>
        </div>

        <form onSubmit={handleCreateOpportunity} className="grid grid-cols-1 md:grid-cols-3 gap-2.5 border border-theme-main rounded-xl p-4 bg-theme-bg">
          <input
            type="text"
            required
            value={oppTitle}
            onChange={(e) => setOppTitle(e.target.value)}
            placeholder="Opportunity title *"
            className="rounded-lg border border-theme-main bg-theme-card px-3 py-2 text-xs text-theme-main"
          />
          <input
            type="text"
            required
            value={oppOrganizer}
            onChange={(e) => setOppOrganizer(e.target.value)}
            placeholder="Organizer / Partner *"
            className="rounded-lg border border-theme-main bg-theme-card px-3 py-2 text-xs text-theme-main"
          />
          <select
            value={oppType}
            onChange={(e) => setOppType(e.target.value as ArtistOpportunityType)}
            className="rounded-lg border border-theme-main bg-theme-card px-3 py-2 text-xs text-theme-main"
          >
            <option value="grant">Grant</option>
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
            value={oppGenres}
            onChange={(e) => setOppGenres(e.target.value)}
            placeholder="Genres (comma-separated)"
            className="rounded-lg border border-theme-main bg-theme-card px-3 py-2 text-xs text-theme-main"
          />
          <input
            type="text"
            value={oppLocation}
            onChange={(e) => setOppLocation(e.target.value)}
            placeholder="Location / Territory"
            className="rounded-lg border border-theme-main bg-theme-card px-3 py-2 text-xs text-theme-main"
          />
          <input
            type="url"
            value={oppUrl}
            onChange={(e) => setOppUrl(e.target.value)}
            placeholder="Official application URL (https://...)"
            className="rounded-lg border border-theme-main bg-theme-card px-3 py-2 text-xs text-theme-main"
          />
          <input
            type="date"
            value={oppDeadline}
            onChange={(e) => setOppDeadline(e.target.value)}
            className="rounded-lg border border-theme-main bg-theme-card px-3 py-2 text-xs text-theme-main"
          />
          <input
            type="text"
            required
            value={oppSummary}
            onChange={(e) => setOppSummary(e.target.value)}
            placeholder="Summary & eligibility notes *"
            className="md:col-span-2 rounded-lg border border-theme-main bg-theme-card px-3 py-2 text-xs text-theme-main"
          />
          <div className="md:col-span-3 flex flex-wrap items-center justify-between gap-2 pt-1">
            <label className="inline-flex items-center gap-2 text-xs text-theme-main cursor-pointer">
              <input type="checkbox" checked={oppVerified} onChange={(e) => setOppVerified(e.target.checked)} />
              <span>Mark verified &amp; publish immediately</span>
            </label>
            <button type="submit" className="inline-flex items-center gap-1.5 rounded-xl bg-red-700 hover:bg-red-800 px-4 py-2 text-xs font-bold text-white cursor-pointer">
              <Plus className="w-3.5 h-3.5" /> Create Opportunity
            </button>
          </div>
        </form>

        <div className="space-y-2">
          {opportunities.map((o) => (
            <div key={o.id} className="rounded-xl border border-theme-main bg-theme-bg p-3.5 flex flex-wrap items-center justify-between gap-3 text-xs">
              <div className="min-w-0 space-y-0.5">
                <p className="font-bold text-theme-main">
                  {o.title} <span className="text-theme-muted font-normal">by {o.organizer}</span>
                </p>
                <p className="text-[11px] font-mono text-theme-muted">
                  {o.opportunityType} · Status: {o.status} · Verification: {o.verificationStatus}
                </p>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={async () => {
                    await api.adminGrowth.verifyOpportunity(o.id, o.verificationStatus !== "verified");
                    await loadAll();
                  }}
                  className="rounded-lg border border-theme-main bg-theme-card px-2.5 py-1 text-[11px] font-bold text-emerald-400 cursor-pointer"
                >
                  {o.verificationStatus === "verified" ? "Unverify" : "Verify & Publish"}
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    await api.adminGrowth.deleteOpportunity(o.id);
                    await loadAll();
                  }}
                  className="rounded-lg border border-theme-main bg-theme-card p-1.5 text-rose-400 cursor-pointer"
                  aria-label="Delete opportunity"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* 2. Curator Verification & Discovery Playlists */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="rounded-2xl border border-theme-main bg-theme-card p-5 space-y-3">
          <div className="flex items-center gap-2 text-sm font-bold text-theme-main">
            <UserCheck className="w-4 h-4 text-emerald-400" />
            <span>Curator Verification ({curators.length})</span>
          </div>
          {curators.length === 0 ? (
            <p className="text-xs text-theme-muted">No curator profiles submitted yet.</p>
          ) : (
            <div className="space-y-2">
              {curators.map((c) => (
                <div key={c.id} className="rounded-xl border border-theme-main bg-theme-bg p-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div>
                    <p className="font-bold text-theme-main">{c.displayName}</p>
                    <p className="text-[11px] text-theme-muted">
                      {c.verificationStatus} · {c.genres.join(", ") || "Multi-genre"}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={async () => {
                        await api.adminGrowth.verifyCurator(c.id, {
                          verified: c.verificationStatus !== "verified",
                          featured: Boolean(c.featured),
                        });
                        await loadAll();
                      }}
                      className="rounded-lg border border-theme-main bg-theme-card px-2.5 py-1 text-[11px] font-bold text-emerald-400 cursor-pointer"
                    >
                      {c.verificationStatus === "verified" ? "Suspend" : "Verify Curator"}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="rounded-2xl border border-theme-main bg-theme-card p-5 space-y-3">
          <div className="flex items-center gap-2 text-sm font-bold text-theme-main">
            <ListMusic className="w-4 h-4 text-red-400" />
            <span>Discovery Playlists &amp; Disclosure ({playlists.length})</span>
          </div>
          {playlists.length === 0 ? (
            <p className="text-xs text-theme-muted">No discovery playlists created yet.</p>
          ) : (
            <div className="space-y-2">
              {playlists.map((pl) => (
                <div key={pl.id} className="rounded-xl border border-theme-main bg-theme-bg p-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="min-w-0">
                    <p className="font-bold text-theme-main truncate">{pl.title}</p>
                    <p className="text-[11px] text-theme-muted">
                      {pl.playlistKind} · {pl.status} {pl.sponsored ? `· Sponsored (${pl.sponsorLabel || "Disclosed"})` : ""}
                    </p>
                  </div>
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
                      className="rounded-lg border border-theme-main bg-theme-card px-2 py-1 text-[11px] font-bold text-emerald-400 cursor-pointer"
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
                      className="rounded-lg border border-theme-main bg-theme-card px-2 py-1 text-[11px] font-bold text-amber-400 cursor-pointer"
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
                      className="rounded-lg border border-theme-main bg-theme-card px-2 py-1 text-[11px] font-bold text-rose-400 cursor-pointer"
                    >
                      {pl.status === "hidden" ? "Restore" : "Hide"}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* 3. Moderation Reports & Policy Config */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="rounded-2xl border border-theme-main bg-theme-card p-5 space-y-3">
          <div className="flex items-center gap-2 text-sm font-bold text-theme-main">
            <Flag className="w-4 h-4 text-rose-400" />
            <span>Scam &amp; Moderation Reports ({reports.length})</span>
          </div>
          {reports.length === 0 ? (
            <p className="text-xs text-theme-muted">No moderation reports in queue.</p>
          ) : (
            <div className="space-y-2">
              {reports.map((rep) => (
                <div key={rep.id} className="rounded-xl border border-theme-main bg-theme-bg p-3 space-y-2 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-theme-main">
                      {rep.targetType}: {rep.targetTitle || rep.targetId}
                    </span>
                    <span className="font-mono text-[10px] uppercase text-amber-400">{rep.status}</span>
                  </div>
                  <p className="text-[11px] text-theme-muted">{rep.reason}</p>
                  {rep.status === "open" && (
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
                        className="rounded-lg bg-rose-700 px-2.5 py-1 text-[11px] font-bold text-white cursor-pointer"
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
                        className="rounded-lg border border-theme-main bg-theme-card px-2.5 py-1 text-[11px] font-bold text-theme-muted cursor-pointer"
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

        <form onSubmit={handleSaveConfig} className="rounded-2xl border border-theme-main bg-theme-card p-5 space-y-3">
          <div className="flex items-center gap-2 text-sm font-bold text-theme-main">
            <Settings2 className="w-4 h-4 text-red-400" />
            <span>Fair Starter Quotas &amp; Trust Policies</span>
          </div>
          <div className="grid grid-cols-2 gap-3 text-xs">
            <div>
              <label className="block text-[11px] font-bold text-theme-muted mb-1">Starter Max Fans</label>
              <input
                type="number"
                min={10}
                value={freeMaxFans}
                onChange={(e) => setFreeMaxFans(e.target.value)}
                className="w-full rounded-lg border border-theme-main bg-theme-bg px-3 py-2 text-xs text-theme-main"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-theme-muted mb-1">Starter Monthly Pitches</label>
              <input
                type="number"
                min={1}
                value={freeMonthlySubmissions}
                onChange={(e) => setFreeMonthlySubmissions(e.target.value)}
                className="w-full rounded-lg border border-theme-main bg-theme-bg px-3 py-2 text-xs text-theme-main"
              />
            </div>
          </div>
          <label className="flex items-center gap-2 text-xs text-theme-main cursor-pointer">
            <input
              type="checkbox"
              checked={requireCuratorVerification}
              onChange={(e) => setRequireCuratorVerification(e.target.checked)}
            />
            <span>Require Admin verification before curators review playlist pitches</span>
          </label>
          <label className="flex items-center gap-2 text-xs text-theme-main cursor-pointer">
            <input
              type="checkbox"
              checked={autoPublishVerifiedOpportunities}
              onChange={(e) => setAutoPublishVerifiedOpportunities(e.target.checked)}
            />
            <span>Auto-publish verified artist opportunities</span>
          </label>
          <button
            type="submit"
            className="inline-flex items-center gap-1.5 rounded-xl bg-red-700 hover:bg-red-800 px-4 py-2 text-xs font-bold text-white cursor-pointer"
          >
            <CheckCircle2 className="w-3.5 h-3.5" /> Save Growth Policies
          </button>
        </form>
      </div>
    </div>
  );
};
